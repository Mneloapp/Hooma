"use client";

import Image from "next/image";
import Link from "next/link";
import { Fragment, useRef } from "react";
import { ShelfControls } from "./ShelfControls";
import { ArrowRight, MapPin, PackageCheck, Printer, ShieldCheck } from "lucide-react";
import { catalogCategories } from "@/data/catalog";
import type { ProductCardData } from "@/lib/product-card";
import { RefreshButton } from "@/components/RetryPage";
import { Button } from "@/components/Button";
import { HomeCategoryHero } from "@/components/home/HomeCategoryHero";
import { HomeProductShelf } from "@/components/home/HomeProductShelf";
import { useLanguage } from "@/components/LanguageProvider";
import { categoryPath } from "@/lib/seo";

const homepageCategories = [
  ...catalogCategories.filter((category) => category.slug !== "3d-printer"),
  ...catalogCategories.filter((category) => category.slug === "3d-printer"),
];

export function HomeStorefrontClient({ catalogUnavailable, categoryProducts, dailyDealProducts, dailyDealDiscountPercent }: { catalogUnavailable?: boolean; categoryProducts: Record<string, ProductCardData[]>; dailyDealProducts: ProductCardData[]; dailyDealDiscountPercent: number }) {
  const { language } = useLanguage();
  const georgian = language === "ka";
  const categories = useRef<HTMLUListElement>(null);

  return (
    <div className="bg-hooma-background pb-16">
      <HomeCategoryHero />
      <div className="mx-auto max-w-[1480px] space-y-12 px-4 pt-7 sm:px-6 sm:pt-10 lg:px-8">
        {catalogUnavailable && (
          <div role="status" className="flex flex-wrap items-center justify-between gap-4 rounded-lg bg-white p-5 text-sm">
            {georgian ? "პროდუქტების სია დროებით მიუწვდომელია." : "Product listings are temporarily unavailable."}
            <RefreshButton />
          </div>
        )}
        <section aria-labelledby="browse-categories">
          <div className="mb-5 flex items-center justify-between gap-3">
            <h2 id="browse-categories" className="text-xl font-semibold sm:text-2xl">{georgian ? "კატეგორიები" : "Categories"}</h2>
            <Link href="/shop" className="ml-auto flex shrink-0 items-center gap-1 text-sm font-semibold text-hooma-accent hover:underline">
              {georgian ? "ყველა ნივთი" : "Shop all"} <ArrowRight size={16}/>
            </Link>
            <ShelfControls rail={categories} id="category-links" />
          </div>
          <ul id="category-links" ref={categories} className="hide-scrollbar flex snap-x snap-mandatory gap-3 overflow-x-auto pb-3 sm:gap-4">
            {homepageCategories.map(category => (
              <li className="w-36 shrink-0 snap-start sm:w-44 lg:w-[calc((100%_-_80px)/6)]" key={category.slug}>
                <Link className="group block focus-visible:outline-offset-[-2px]" href={categoryPath(category.slug)}>
                  <div className="relative aspect-[4/3] overflow-hidden rounded-lg bg-hooma-panel">
                    <Image src={`/homepage/${category.slug}-category-hero.webp`} alt="" fill sizes="240px"
                      className="object-cover object-right transition-transform duration-500 group-hover:scale-105" />
                  </div>
                  <span className="mt-2 block text-sm font-medium group-hover:text-hooma-accent">{georgian ? category.nameKa : category.name}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
        <div className="space-y-10 sm:space-y-14">
          {homepageCategories.map((category) => (
            <Fragment key={category.slug}>
              <HomeProductShelf showPrice title={georgian ? category.nameKa : category.name} products={categoryProducts[category.slug] ?? []} href={categoryPath(category.slug)} />
              {category.slug === "fashion" ? <>
                <HomeProductShelf
                  eyebrow={georgian ? `დღევანდელი ფასდაკლება −${dailyDealDiscountPercent}%` : `Today's discount −${dailyDealDiscountPercent}%`}
                  title={georgian ? "დღის შეთავაზებები" : "Daily deals"}
                  products={dailyDealProducts}
                  href="/deals"
                  showPrice
                />
                <section className="grid gap-5 border-y border-hooma-text/10 bg-hooma-text p-6 text-white md:grid-cols-[1fr_auto] md:items-center lg:p-8">
                  <div><p className="text-xs font-semibold uppercase tracking-[0.18em] text-hooma-secondary">{georgian ? "შენი იდეა" : "Custom made by Hooma"}</p><h2 className="mt-3 text-2xl font-semibold tracking-tight sm:text-3xl">{georgian ? "სხვა ზომა ან ფორმა გჭირდება?" : "Need a different shape or size?"}</h2><p className="mt-3 max-w-2xl text-sm leading-6 text-white/60">{georgian ? "გამოგვიგზავნე ფოტო ან ზომები. გეტყვით, შეგვიძლია თუ არა ნივთის დამზადება, რა ეღირება და რამდენი დრო დასჭირდება." : "Send a photo, dimensions, or an existing model and our operator will review feasibility and timing."}</p></div>
                  <Button href="/account/custom-orders" variant="secondary" className="border-white/15 bg-white text-hooma-text">{georgian ? "ინდივიდუალური შეკვეთა" : "Request a custom part"}<ArrowRight size={15} className="ml-2" /></Button>
                </section>
              </> : null}
            </Fragment>
          ))}
        </div>

        <section className="grid gap-5 border-t border-hooma-text/15 py-8 lg:grid-cols-[0.9fr_1.1fr] lg:py-12">
          <div><p className="text-xs font-semibold uppercase tracking-[0.2em] text-hooma-accent">{georgian ? "Hooma-ს შეკვეთის პროცესი" : "Hooma order flow"}</p><h2 className="mt-3 text-3xl font-semibold tracking-tight">{georgian ? "აირჩიე, შეუკვეთე, მიიღე" : "Choose, order, receive"}</h2><p className="mt-4 max-w-xl text-sm leading-7 text-hooma-muted">{georgian ? "წარმოება იწყება მხოლოდ ოპერატორის დადასტურების შემდეგ. თითოეული ეტაპის სტატუსს შენს ანგარიშში ნახავ." : "Production starts only after operator confirmation. Follow every stage from your account."}</p><Button href="/how-it-works" variant="secondary" className="mt-6">{georgian ? "როგორ შევუკვეთოთ?" : "How to order"}</Button></div>
          <div className="grid gap-3 sm:grid-cols-2">
            {(georgian
              ? [[PackageCheck, "1. შეკვეთა", "აირჩიე პროდუქტი, ფერი და მასალა"], [ShieldCheck, "2. დადასტურება", "ვამოწმებთ შენს არჩევანს"], [Printer, "3. დამზადება", "მომზადება 3 სამუშაო დღეში"], [MapPin, "4. მიწოდება", "სტატუსს ანგარიშში ნახავ"]]
              : [[PackageCheck, "1. Order", "Choose a product, color, and material"], [ShieldCheck, "2. Confirmation", "An operator checks the configuration"], [Printer, "3. Production", "Prepared within 3 business days"], [MapPin, "4. Delivery", "Track it in your account"]]
            ).map(([Icon, title, copy]) => { const StepIcon = Icon as typeof Printer; return <div key={String(title)} className="border-l border-hooma-text/15 px-4 py-2"><StepIcon size={18} className="text-hooma-accent" /><h3 className="mt-3 text-sm font-semibold">{String(title)}</h3><p className="mt-1 text-xs leading-5 text-hooma-muted">{String(copy)}</p></div>; })}
          </div>
        </section>
      </div>
    </div>
  );
}
