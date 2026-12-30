import "server-only";

import { unstable_cache } from "next/cache";
import { STOREFRONT_CATALOG_CACHE_TAG } from "@/lib/storefront-cache";
import { createAdminClient } from "@/lib/supabase/admin";

const DEFAULT_DAILY_DEAL_DISCOUNT_PERCENT = 50;

function validDiscountPercent(value: unknown) {
  const discount = Number(value);
  return Number.isFinite(discount) && discount >= 1 && discount < 100
    ? discount
    : DEFAULT_DAILY_DEAL_DISCOUNT_PERCENT;
}

export type DailyDeal = {
  dealDate: string;
  productId: string;
  variantId: string;
  slug: string;
  name: string;
  nameEn: string;
  image: string;
  sku: string;
  sizeLabel: string;
  originalPrice: number | null;
  dealPrice: number | null;
  discountPercent: number;
  preview: boolean;
};

export function getTbilisiDate(date = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Tbilisi",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

type DailyOffers = { date: string; deals: DailyDeal[]; isPreview: boolean; discountPercent: number };

function emptyDeals(date: string, isPreview: boolean): DailyOffers {
  return { date, deals: [], isPreview, discountPercent: DEFAULT_DAILY_DEAL_DISCOUNT_PERCENT };
}

async function loadDailyDeals(date: string): Promise<DailyOffers> {
  const admin = createAdminClient() as any;
  if (!admin) return emptyDeals(date, true);

  // This RPC takes an advisory lock. Reconcile on a cache miss, sharing a
  // single time budget with the read. Never publish unverified discounts.
  const signal = AbortSignal.timeout(3000);
  const activation = await admin.rpc("activate_daily_deals", { target_date: date }).abortSignal(signal);
  if (activation.error) throw new Error("DEAL_REFRESH_UNAVAILABLE");

  const { data, error } = await admin
    .from("daily_deal_items")
    .select(`
      deal_date,
      product_id,
      variant_id,
      original_price,
      deal_price,
      discount_percent,
      products!daily_deal_items_product_id_fkey (
        slug,
        hooma_name,
        name_ka,
        hero_image,
        base_price,
        sale_price,
        catalog_audit_applied_at
      ),
      product_variants!daily_deal_items_variant_id_fkey (
        sku,
        size_label,
        image,
        price,
        is_active
      )
    `)
    .eq("deal_date", date)
    .order("position", { ascending: true })
    .abortSignal(signal);
  if (error) throw new Error("DEAL_READ_UNAVAILABLE");
  if (!data?.length) return emptyDeals(date, false);

  const deals = data.flatMap((row: any) => {
    const product = Array.isArray(row.products) ? row.products[0] : row.products;
    const variant = Array.isArray(row.product_variants) ? row.product_variants[0] : row.product_variants;
    const currentPrice = Number(variant?.price ?? product?.sale_price ?? product?.base_price);
    if (!product?.catalog_audit_applied_at || variant?.is_active !== true || !Number.isFinite(currentPrice) || currentPrice <= 0) {
      return [];
    }
    return [{
      dealDate: row.deal_date,
      productId: row.product_id,
      variantId: row.variant_id,
      slug: product.slug,
      name: product.name_ka || product.hooma_name,
      nameEn: product.hooma_name || product.name_ka,
      image: variant.image || product.hero_image || "/catalog-placeholders/home.svg",
      sku: variant.sku,
      sizeLabel: variant.size_label || "Standard",
      originalPrice: Number(row.original_price),
      dealPrice: Number(row.deal_price),
      discountPercent: validDiscountPercent(row.discount_percent),
      preview: false,
    } satisfies DailyDeal];
  });

  if (!deals.length) return emptyDeals(date, false);
  return { date, deals, isPreview: false, discountPercent: deals[0].discountPercent };
}

// Public display only. The Tbilisi date is part of the key, so yesterday's
// offers can never roll over. Checkout still calculates prices on the server.
const cachedDailyDeals = unstable_cache(loadDailyDeals, ["storefront-daily-deals-v1"], {
  revalidate: 60,
  tags: [STOREFRONT_CATALOG_CACHE_TAG],
});

export async function getDailyDeals(): Promise<DailyOffers> {
  const date = getTbilisiDate();
  try {
    return await cachedDailyDeals(date);
  } catch {
    // A failed read must not replace a successful cache entry.
    console.warn("[daily-deals] Offers temporarily unavailable.");
    return emptyDeals(date, true);
  }
}
