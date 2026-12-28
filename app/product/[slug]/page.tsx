import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { additionalCopy } from "@/lib/catalog-copy";
import { ChevronRight, Clock3, Factory, FlaskConical, ShieldCheck, Truck } from "lucide-react";
import { ProductImageGallery } from "@/components/ProductImageGallery";
import { ProductConfigurator } from "@/components/ProductConfigurator";
import { ProductShelf } from "@/components/ProductShelf";
import { getDailyDeals } from "@/lib/daily-deals";
import { applyProductCardDeal } from "@/lib/product-card";
import { getAdminPreviewProductById, getStorefrontCatalogPage, getStorefrontProductBySlug } from "@/lib/storefront-catalog";
import { getProductReviewData } from "@/lib/product-reviews";
import { ProductRatingSummary } from "@/components/reviews/ProductRatingSummary";
import { ProductReviewsSection } from "@/components/reviews/ProductReviewsSection";
import { LocalizedText } from "@/components/LocalizedText";
import { getCategory } from "@/data/catalog";
import { JsonLd } from "@/components/JsonLd";
import { buildProductReviewStructuredData, buildStructuredProductCategory } from "@/lib/product-structured-data";
import { absoluteUrl, categoryPath, compactDescription, privatePageMetadata, publicPageMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";

const getProductBySlug = cache(getStorefrontProductBySlug);

type ProductPageParams = { slug: string };
type ProductPageSearchParams = { preview?: string };

export async function generateMetadata({ params, searchParams }: {
  params: Promise<ProductPageParams>;
  searchParams: Promise<ProductPageSearchParams>;
}): Promise<Metadata> {
  const [{ slug }, { preview: previewId }] = await Promise.all([params, searchParams]);
  const product = previewId
    ? await getAdminPreviewProductById(previewId)
    : await getProductBySlug(slug);
  if (!product || product.slug !== slug) return privatePageMetadata;

  const metadata = publicPageMetadata({
    title: product.nameKa,
    description: compactDescription(product.shortDescriptionKa || product.shortDescription),
    path: `/product/${encodeURIComponent(product.slug)}`,
    image: product.heroImage,
    index: !previewId,
  });
  return previewId ? { ...metadata, robots: privatePageMetadata.robots } : metadata;
}

export default async function ProductPage({ params, searchParams }: { params: Promise<ProductPageParams>; searchParams: Promise<ProductPageSearchParams> }) {
  const { slug } = await params;
  const { preview: previewId } = await searchParams;
  const [previewProduct, dailyDeals] = await Promise.all([
    previewId ? getAdminPreviewProductById(previewId) : Promise.resolve(null),
    previewId ? Promise.resolve({ deals: [] }) : getDailyDeals(),
  ]);
  if (previewId && (!previewProduct || previewProduct.slug !== slug)) notFound();
  const product = previewProduct ?? await getProductBySlug(slug);
  if (!product) notFound();
  const reviewData = await getProductReviewData(product.id);
  const activeDeal = dailyDeals.deals.find((deal) => deal.productId === product.id && deal.dealPrice !== null && deal.originalPrice !== null);
  const dailyDealByProductId = new Map(dailyDeals.deals.map((deal) => [deal.productId, deal]));
  const defaultVariant = product.variants.find(item => item.availableColors.length && item.availableMaterials.length) ?? product.variants[0];
  const detailKa = additionalCopy(product.shortDescriptionKa, product.longDescriptionKa);
  const detailEn = additionalCopy(product.shortDescription, product.longDescription);
  const localizedCategory = getCategory(product.categorySlug);
  const localizedSubcategory = localizedCategory?.subcategories.find((subcategory) => subcategory.slug === product.subcategorySlug);
  const recommendationPage = await getStorefrontCatalogPage({
    category: product.categorySlug,
    subcategory: product.subcategorySlug,
    sort: "featured",
    pageSize: 12,
  }).catch(() => ({ products: [] }));
  const recommendations = recommendationPage.products.filter((item) => item.id !== product.id).slice(0, 8);
  const categoryUrl = categoryPath(product.categorySlug);
  const productUrl = absoluteUrl(`/product/${encodeURIComponent(product.slug)}`);
  const productImages = Array.from(new Set([product.heroImage, ...product.galleryImages])).map(absoluteUrl);
  const offerVariant = activeDeal
    ? product.variants.find((variant) => variant.id === activeDeal.variantId) ?? defaultVariant
    : defaultVariant;
  const offerPrice = activeDeal?.dealPrice ?? offerVariant.price;
  const structuredCategory = buildStructuredProductCategory(localizedCategory?.name, localizedSubcategory?.name);
  const reviewStructuredData = buildProductReviewStructuredData({
    ratingAverage: product.ratingAverage,
    ratingCount: product.ratingCount,
    reviews: reviewData.reviews,
  });
  const productJsonLd = !previewProduct && offerPrice !== null ? {
    "@context": "https://schema.org",
    "@type": "Product",
    "@id": `${productUrl}#product`,
    name: product.nameKa,
    alternateName: product.hoomaName !== product.nameKa ? product.hoomaName : undefined,
    description: compactDescription(product.shortDescriptionKa || product.shortDescription),
    image: productImages,
    sku: offerVariant.sku || undefined,
    brand: { "@type": "Brand", name: "Hooma" },
    category: structuredCategory,
    url: productUrl,
    ...reviewStructuredData,
    offers: {
      "@type": "Offer",
      url: productUrl,
      price: Number(offerPrice).toFixed(2),
      priceCurrency: "GEL",
      availability: product.isOrderable ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
      itemCondition: "https://schema.org/NewCondition",
      seller: { "@id": absoluteUrl("/#store") },
    },
  } : null;
  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "მთავარი", item: absoluteUrl("/") },
      { "@type": "ListItem", position: 2, name: "კატალოგი", item: absoluteUrl("/shop") },
      { "@type": "ListItem", position: 3, name: localizedCategory?.nameKa ?? product.category, item: absoluteUrl(categoryUrl) },
      { "@type": "ListItem", position: 4, name: product.nameKa, item: productUrl },
    ],
  };

  return (
    <div className="mx-auto max-w-[1480px] px-4 py-3 sm:py-6 sm:px-6 lg:px-8">
      {productJsonLd ? <JsonLd data={productJsonLd} /> : null}
      {!previewProduct ? <JsonLd data={breadcrumbJsonLd} /> : null}
      {previewProduct ? <div className="mb-5 flex items-start gap-3 rounded-2xl border border-blue-200 bg-blue-50 p-4 text-blue-950"><FlaskConical size={19} className="mt-0.5 shrink-0" /><div><p className="font-semibold"><LocalizedText ka="ადმინის სატესტო Preview" en="Admin test preview" /></p><p className="mt-1 text-sm leading-6 text-blue-900/75"><LocalizedText ka="ეს Draft მხოლოდ ავტორიზებულ თანამშრომელს უჩანს. კალათაში დამატება და შეკვეთა გამორთულია." en="This draft is visible only to authorized staff. Cart and ordering are disabled." /></p></div></div> : null}
      <nav aria-label="Breadcrumb" className="mb-5 hidden items-center gap-1.5 sm:flex overflow-x-auto text-xs text-hooma-muted hide-scrollbar"><Link href="/" className="hover:text-hooma-text"><LocalizedText ka="მთავარი" en="Home" /></Link><ChevronRight size={13} /><Link href="/shop" className="hover:text-hooma-text"><LocalizedText ka="კატალოგი" en="Catalog" /></Link><ChevronRight size={13} /><Link href={categoryUrl} className="hover:text-hooma-text"><LocalizedText ka={localizedCategory?.nameKa ?? product.category} en={localizedCategory?.name ?? product.category} /></Link><ChevronRight size={13} /><span className="truncate text-hooma-text"><LocalizedText ka={product.nameKa} en={product.hoomaName} /></span></nav>

      <section className="grid grid-cols-1 items-start gap-4 lg:gap-x-7 lg:gap-y-1 lg:grid-rows-[min-content_1fr] lg:grid-cols-[minmax(0,0.95fr)_minmax(0,0.9fr)_330px] xl:gap-x-10">
        <div className="min-w-0 lg:row-span-2"><ProductImageGallery images={[product.heroImage, ...product.galleryImages]} name={product.nameKa} nameEn={product.hoomaName} />{product.videoUrl ? <div className="mt-4 overflow-hidden rounded-2xl bg-hooma-text"><video src={product.videoUrl} controls preload="metadata" playsInline className="aspect-video w-full object-contain"><LocalizedText ka="თქვენი ბრაუზერი ვიდეოს ვერ აჩვენებს." en="Your browser cannot display this video." /></video></div> : null}</div>

        <div className="row-start-1 min-w-0 [overflow-wrap:anywhere] lg:col-start-2">
          <Link href={categoryUrl} className="text-xs font-semibold text-hooma-accent hover:underline"><LocalizedText ka={localizedCategory?.nameKa ?? product.category} en={localizedCategory?.name ?? product.category} /></Link>
          <h1 className="mt-1 text-xl font-semibold leading-snug sm:text-3xl"><LocalizedText ka={product.nameKa} en={product.hoomaName} /></h1>
          {product.ratingCount ? <Link href="#reviews" className="mt-3 inline-flex rounded-full border border-hooma-text/10 bg-white/65 px-3 py-2 transition hover:border-hooma-accent/35"><ProductRatingSummary average={product.ratingAverage} ratingCount={product.ratingCount} salesCount={product.salesCount} detailed /></Link> : null}
        </div>
        <div className="order-last min-w-0 [overflow-wrap:anywhere] lg:col-start-2 lg:row-start-2">

          <dl className="mt-6 divide-y divide-hooma-text/10 border-y border-hooma-text/10">
            {([
              [Clock3, "მომზადება", "Preparation", `${product.leadTimeDays} სამუშაო დღე`, `${product.leadTimeDays} business days`],
              [Factory, "წარმოება", "Production", "თბილისი", "Tbilisi"],
              [Truck, "მიწოდება", "Delivery", "ტრეკინგით", "Tracked"],
            ] as const).map(([Icon, labelKa, labelEn, valueKa, valueEn]) => (
              <div key={labelEn} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-3 text-sm">
                <dt className="flex items-center gap-2 text-hooma-muted">
                  <Icon size={17} className="text-hooma-accent" aria-hidden="true" />
                  <LocalizedText ka={labelKa} en={labelEn} />
                </dt>
                <dd className="ml-auto font-medium"><LocalizedText ka={valueKa} en={valueEn} /></dd>
              </div>
            ))}
          </dl>

          <div className="mt-8">
            <h2 className="text-xl font-semibold"><LocalizedText ka="პროდუქტის შესახებ" en="About this product" /></h2>
            <p className="mt-3 text-sm leading-7 text-hooma-muted">
              <LocalizedText ka={product.shortDescriptionKa} en={product.shortDescription} />
            </p>
            <LocalizedText
              ka={detailKa && <p className="mt-3 text-sm leading-7">{detailKa}</p>}
              en={detailEn && <p className="mt-3 text-sm leading-7">{detailEn}</p>}
            />
          </div>

          <div className="mt-8 rounded-2xl bg-hooma-panel p-5"><div className="flex items-center gap-2"><ShieldCheck size={18} className="text-hooma-accent" /><h2 className="font-semibold"><LocalizedText ka="უსაფრთხოება და მოვლა" en="Safety and care" /></h2></div><p className="mt-3 text-sm leading-6 text-hooma-muted"><LocalizedText ka="არ მოათავსოთ მაღალი ტემპერატურის ან ღია ცეცხლის სიახლოვეს. საბავშვო და საკვებთან დაკავშირებული პროდუქტები გამოქვეყნდება მხოლოდ შესაბამისი გამოყენების შემოწმების შემდეგ." en="Keep away from high temperatures and open flames. Children’s and food-related products are published only after their intended use has been reviewed." /></p></div>
        </div>

        <ProductConfigurator product={product} dailyDeal={activeDeal ? {
          variantId: activeDeal.variantId,
          originalPrice: activeDeal.originalPrice!,
          dealPrice: activeDeal.dealPrice!,
          discountPercent: activeDeal.discountPercent,
        } : undefined} />
      </section>

      <ProductReviewsSection productId={product.id} slug={product.slug} productName={product.nameKa} productNameEn={product.hoomaName} average={product.ratingAverage} ratingCount={product.ratingCount} salesCount={product.salesCount} reviews={reviewData.reviews} context={reviewData.context} allowReview={!previewProduct && product.isOrderable} />

      <div className="mt-14"><ProductShelf title="მსგავსი პროდუქტები" titleEn="Similar products" products={recommendations.map((item) => applyProductCardDeal(item, dailyDealByProductId.get(item.id)))} href={categoryUrl} /></div>
    </div>
  );
}
