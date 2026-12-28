"use client";

import type { ProductVariant } from "@/data/products";
import { localizedDimensions, hasDimensionUnit } from "@/lib/catalog-copy";
import { useLanguage } from "./LanguageProvider";
import { cn } from "@/lib/utils";

export function VariantSelector({
  variants,
  selectedId,
  onChange,
}: {
  variants: ProductVariant[];
  selectedId: string;
  onChange: (variant: ProductVariant) => void;
}) {
  const ka = useLanguage().language === "ka";
  return (
    <div className="grid gap-2">
      <p className="text-sm font-medium">{ka ? "ვარიანტი" : "Option"}</p>
      {variants.map((variant, index) => (
        <button
          key={variant.id}
          type="button"
          aria-pressed={selectedId === variant.id}
          onClick={() => onChange(variant)}
          className={cn(
            "rounded-xl border p-3 text-left text-sm transition",
            selectedId === variant.id ? "border-hooma-accent bg-hooma-accent/10" : "border-hooma-text/10 bg-white hover:border-hooma-accent/50",
          )}
        >
          <span className="font-medium">
            {!variant.sizeLabel || /^(standard|catalog|default)$/i.test(variant.sizeLabel)
              ? (ka ? "ვარიანტი " : "Option ") + (index + 1) : variant.sizeLabel}
          </span>
          <span className="mt-1 block text-xs text-hooma-muted">
            {[hasDimensionUnit(variant.productDimensionsCm) && localizedDimensions(variant.productDimensionsCm, ka),
              ...variant.availableMaterials].filter(Boolean).join(" · ")}
          </span>
        </button>
      ))}
    </div>
  );
}
