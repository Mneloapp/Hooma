"use client";

import Image from "next/image";
import { useMemo, useState } from "react";
import { localizedDimensions } from "@/lib/catalog-copy";
import { BadgePercent, Layers3 } from "lucide-react";
import type { Product, ProductVariant } from "@/data/products";
import { Button } from "./Button";
import { SwatchSelector } from "./SwatchSelector";
import { VariantSelector } from "./VariantSelector";
import { useCart } from "./CartContext";
import { fixedMulticolorLabel } from "@/data/product-colors";
import { useLanguage } from "./LanguageProvider";
import { ProductSupplyNotice } from "./ProductSupplyNotice";

type DailyDealPricing = {
  variantId: string;
  originalPrice: number;
  dealPrice: number;
  discountPercent: number;
};

export function ProductConfigurator({ product, compact = false, dailyDeal }: { product: Product; compact?: boolean; dailyDeal?: DailyDealPricing }) {
  const { language } = useLanguage();
  const georgian = language === "ka";
  const initialVariant = product.variants.find((item) => item.id === dailyDeal?.variantId)
    ?? product.variants.find(item => item.availableColors.length && item.availableMaterials.length)
    ?? product.variants[0];
  const [variant, setVariant] = useState<ProductVariant>(initialVariant);
  const [material, setMaterial] = useState(initialVariant.availableMaterials[0] ?? "");
  const [color, setColor] = useState(initialVariant.availableColors[0] ?? "");
  const [quantity, setQuantity] = useState(1);
  const { addItem } = useCart();
  const orderable = product.isOrderable && product.sourcePlatform !== "other" && Boolean(material.trim() && color.trim()) && variant.price !== null;
  const fixedMulticolor = variant.colorMode === "fixed_multicolor" && variant.amsRequired;
  const activeDeal = dailyDeal?.variantId === variant.id ? dailyDeal : undefined;
  const displayPrice = activeDeal?.dealPrice ?? variant.price;

  const selectVariant = (nextVariant: ProductVariant) => {
    setVariant(nextVariant);
    setMaterial(nextVariant.availableMaterials[0] ?? "");
    setColor(nextVariant.availableColors[0] ?? "");
  };

  const specs = useMemo(
    () => [
      [georgian ? "ზომები" : "Dimensions", localizedDimensions(variant.productDimensionsCm, georgian)],
      [georgian ? "მასალა" : "Material", material || "—"],
      [georgian ? "მომზადება" : "Preparation", product.leadTimeDays + (georgian ? " სამუშაო დღე" : " business days")],
      [georgian ? "კოდი" : "SKU", variant.sku],
    ],
    [georgian, material, product.leadTimeDays, variant],
  );

  const addConfiguredItem = () => {
    if (!orderable) return;
    addItem({
    product_id: product.id,
    variant_id: variant.id,
    inventory_id: null,
    product_name: product.hoomaName,
    name: product.nameKa,
    image: variant.image,
    sku: variant.sku,
    size_label: variant.sizeLabel,
    material,
    color,
    quantity,
    price: displayPrice,
    pricePlaceholder: variant.pricePlaceholder,
    price_placeholder: variant.pricePlaceholder,
    });
  };

  return (
    <div className={compact ? "rounded-2xl bg-white p-5" : "min-w-0 rounded-lg border border-hooma-text/15 bg-white p-4 [overflow-wrap:anywhere] lg:sticky lg:top-32 lg:col-start-3 lg:row-span-2 lg:row-start-1"}>
      {compact ? <div className="relative mb-5 aspect-[4/3] overflow-hidden rounded-xl bg-hooma-panel"><Image src={variant.image} alt={product.nameKa} fill className="object-cover" sizes="(min-width: 1024px) 40vw, 100vw" /></div> : null}
      <div className="space-y-3">
      {!compact ? <div className="border-b border-hooma-text/10 pb-4">
        {activeDeal ? <p className="mb-3 flex items-center gap-2 text-sm font-bold text-red-600"><BadgePercent size={17} />{georgian ? "დღის შეთავაზება" : "Daily deal"} · −{activeDeal.discountPercent}%</p> : null}
        <p className="sr-only">{georgian ? "ფასი" : "Price"}</p>
        <div aria-live="polite" className="mt-1 flex flex-wrap items-baseline gap-2">
          <p className={`text-2xl font-semibold ${activeDeal ? "text-red-600" : ""}`}>{displayPrice === null ? (georgian ? variant.pricePlaceholder : "Price after review") : `₾${displayPrice.toFixed(2)}`}</p>
          {activeDeal ? <span className="text-sm text-hooma-muted line-through">₾{activeDeal.originalPrice.toFixed(2)}</span> : null}
        </div>
      </div> : null}
        {product.variants.length > 1 ? <VariantSelector variants={product.variants} selectedId={variant.id} onChange={selectVariant} /> : null}
        <div className="rounded-lg bg-hooma-panel p-4 text-sm">
          {specs.map(([label, value]) => <div key={label} className="flex justify-between gap-4 border-b border-hooma-text/10 py-2.5 last:border-0"><span className="shrink-0 text-hooma-muted">{label}</span><span className="text-right font-medium">{value}</span></div>)}
        </div>
        {variant.availableMaterials.length > 1 && <SwatchSelector label={georgian ? "მასალა" : "Material"} options={variant.availableMaterials} value={material} onChange={setMaterial} />}
        {fixedMulticolor ? <div className="rounded-2xl border border-hooma-text/10 bg-hooma-panel/70 p-4"><div className="flex items-center gap-2"><Layers3 size={17} className="text-hooma-accent" /><p className="text-sm font-semibold">{georgian ? fixedMulticolorLabel : "Multicolor — as shown"}</p></div><p className="mt-3 text-xs leading-5 text-hooma-muted">{georgian ? "ეს არის ფიქსირებული ფერების კომბინაცია. პროდუქტი დამზადდება ზუსტად ფოტოზე ნაჩვენები ფერებით და ცალკეული ფერის არჩევა საჭირო არ არის." : "This is a fixed colour combination. The product is made in the colors shown in the photo, so no separate color selection is needed."}</p></div> : <SwatchSelector label={georgian ? "ფერი" : "Color"} options={variant.availableColors} value={color} onChange={setColor} />}
        <div>
          <p className="mb-3 text-sm font-medium">{georgian ? "რაოდენობა" : "Quantity"}</p>
          <div className="inline-flex items-center rounded-full border border-hooma-text/10 bg-white">
            <button type="button" aria-label={georgian ? "რაოდენობის შემცირება" : "Decrease quantity"} disabled={quantity <= 1} className="h-11 w-11 disabled:opacity-35" onClick={() => setQuantity(Math.max(1, quantity - 1))}>−</button>
            <span className="w-8 text-center text-sm">{quantity}</span>
            <button type="button" aria-label={georgian ? "რაოდენობის გაზრდა" : "Increase quantity"} className="h-11 w-11 disabled:opacity-35" disabled={quantity >= 20} onClick={() => setQuantity(Math.min(20, quantity + 1))}>+</button>
          </div>
        </div>
        <div className={compact ? "" : "sticky bottom-0 z-20 bg-white py-2 pb-[max(.5rem,env(safe-area-inset-bottom))] max-lg:pr-14 max-lg:shadow-[0_-8px_12px_white] lg:static"}>
          <Button className="w-full flex-wrap" onClick={addConfiguredItem} disabled={!orderable}>
            {orderable ? (georgian ? "კალათაში დამატება" : "Add to cart") : (georgian ? "მიუწვდომელია" : "Unavailable")}
            {orderable && quantity > 1 && displayPrice !== null && (
              <span className="ml-2 tabular-nums">· {(displayPrice * quantity).toFixed(2)} ₾</span>
            )}
          </Button>
        </div>
        {compact ? <div className="flex items-center justify-between rounded-2xl border border-hooma-text/10 bg-white p-4">
          <div><p className="text-xs text-hooma-muted">{georgian ? "ფასი" : "Price"}</p><p className="mt-1 font-semibold">{displayPrice === null ? (georgian ? variant.pricePlaceholder : "Price after review") : `₾${displayPrice.toFixed(2)}`}</p></div>
          <span className="rounded-full bg-amber-100 px-3 py-1.5 text-xs font-medium text-amber-800">Catalog preview</span>
        </div> : null}
          <p className="mt-3 text-xs leading-5 text-hooma-muted">{georgian ? "ეკრანზე ნაჩვენები ფერი შესაძლოა რეალური მასალისგან მცირედ განსხვავდებოდეს." : "The color shown on screen may differ slightly from the physical material."}</p>
        {!compact ? <ProductSupplyNotice /> : null}
        {!orderable && <p role="status" className="text-center text-xs leading-5 text-hooma-muted">
          {georgian ? "ამ ვარიანტის შეკვეთა ამჟამად შეუძლებელია." : "This option is currently unavailable."}
        </p>}
      </div>
    </div>
  );
}
