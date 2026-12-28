"use client";

import Image from "next/image";
import Link from "next/link";
import { Clock3 } from "lucide-react";
import type { ProductCardData } from "@/lib/product-card";
import { useLanguage } from "./LanguageProvider";
import { ProductRatingSummary } from "@/components/reviews/ProductRatingSummary";
import { getCategory } from "@/data/catalog";
import { catalogImageUrl } from "@/lib/catalog-media";

export function ProductCard({ product, compact = false, imageSizes }: { product: ProductCardData; compact?: boolean; imageSizes?: string }) {
  const { language } = useLanguage();
  const category = getCategory(product.categorySlug);
  const subcategory = category?.subcategories.find((item) => item.slug === product.subcategorySlug);
  const categoryLabel = language === "ka"
    ? category?.nameKa ?? product.category
    : category?.name ?? product.category;
  const subcategoryLabel = language === "ka"
    ? subcategory?.nameKa ?? product.subcategory
    : subcategory?.name ?? product.subcategory;
  const href = product.href ?? (product.categorySlug === "custom-parts" ? "/account/custom-orders" : `/product/${product.slug}`);
  const showOriginalPrice = product.originalPrice !== null
    && product.originalPrice !== undefined
    && product.price !== null
    && product.originalPrice > product.price;

  return (
    <Link href={href} className="group block h-full min-w-0">
      <div className={`flex h-full flex-col overflow-hidden border border-hooma-text/10 bg-white/80 transition duration-300 group-hover:-translate-y-1.5 group-hover:border-hooma-accent/35 group-hover:shadow-soft rounded-lg`}>
        <div className="relative aspect-[4/3] shrink-0 overflow-hidden bg-hooma-panel">
          <Image
            src={catalogImageUrl(product.heroImage, compact ? 640 : 960)}
            alt={language === "ka" ? product.nameKa : product.hoomaName}
            fill
            className="object-cover transition duration-700 group-hover:scale-[1.025]"
            sizes={imageSizes ?? (compact ? "(min-width: 640px) 270px, 238px" : "(min-width: 1280px) 335px, (min-width: 1024px) 30vw, (min-width: 640px) 45vw, 100vw")}
          />
          {product.discountPercent ? <span className="absolute left-2 top-2 sm:left-4 sm:top-4 rounded-full bg-hooma-accent px-3 py-1.5 text-xs font-bold text-white shadow">−{product.discountPercent}%</span> : null}
          {!product.isOrderable ? <span className="absolute left-4 top-4 rounded-full border border-white/40 bg-white/85 px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-hooma-text backdrop-blur">{language === "ka" ? "ნიმუში" : "Preview"}</span> : null}
          <div className="absolute inset-x-4 bottom-4 hidden translate-y-3 items-center justify-between rounded-full bg-hooma-text/88 px-4 py-3 text-xs font-medium text-white opacity-0 backdrop-blur-md transition duration-300 group-hover:translate-y-0 group-hover:opacity-100 sm:flex">
            <span>{language === "ka" ? "პროდუქტის ნახვა" : "View product"}</span>
            <span className="text-hooma-secondary">{language === "ka" ? "გახსნა" : "Open"}</span>
          </div>
        </div>
        <div className={compact ? "flex flex-1 flex-col p-2.5 sm:p-4" : "flex flex-1 flex-col p-5"}>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-xs sm:mb-3 text-hooma-muted">
            <span className="min-w-0 truncate">{categoryLabel}</span>
            <span className="flex items-center gap-1.5"><Clock3 size={13} />{product.leadTimeDays} {language === "ka" ? "სამუშაო დღე" : "business days"}</span>
          </div>
          <h3 className={`${compact ? "line-clamp-2 min-h-10 text-sm sm:min-h-12 sm:text-base" : "text-xl"} font-semibold tracking-normal [overflow-wrap:anywhere]`}>{language === "ka" ? product.nameKa : product.hoomaName}</h3>
          {product.ratingCount || product.salesCount ? <div className="mt-2.5"><ProductRatingSummary average={product.ratingAverage} ratingCount={product.ratingCount} salesCount={product.salesCount} language={language} /></div> : null}
          <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-3 text-sm sm:pt-5">
            <span className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5">
              <span className="origin-left font-semibold tabular-nums text-hooma-text transition group-hover:scale-105 group-hover:text-hooma-accent [overflow-wrap:anywhere] sm:text-base">
                {product.price === null ? (language === "ka" ? product.pricePlaceholder : "Price after review") : `₾${product.price.toFixed(2)}`}
              </span>
              {showOriginalPrice ? <span className="shrink-0 text-xs text-hooma-muted line-through">₾{product.originalPrice!.toFixed(2)}</span> : null}
            </span>
            <span className="hidden truncate text-xs text-hooma-muted sm:block">{subcategoryLabel}</span>
          </div>
        </div>
      </div>
    </Link>
  );
}
