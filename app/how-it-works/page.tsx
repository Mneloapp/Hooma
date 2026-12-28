"use client";

import { ArrowRight, CheckCircle2, ClipboardCheck, CreditCard, PackageCheck, Printer, Truck } from "lucide-react";
import { Button } from "@/components/Button";
import { useLanguage } from "@/components/LanguageProvider";

const stepsKa = [
  ["01", "აირჩიე პროდუქტი", "მოძებნე კატეგორიებით, აირჩიე ვერსია, მასალა, ფერი და რაოდენობა.", ClipboardCheck],
  ["02", "გადაიხადე უსაფრთხოდ", "სრული თანხა გადაიხადე BOG-ის დაცულ გვერდზე — განვადებისა და თანხის გაყოფის გარეშე.", CreditCard],
  ["03", "შეკვეთის დადასტურება", "გადახდის დადასტურების შემდეგ ვამოწმებთ შენს არჩევანს, მისამართსა და მომზადების ვადას.", CheckCircle2],
  ["04", "ვამზადებთ", "ნივთს შერჩეული ფერითა და მასალით ვამზადებთ.", Printer],
  ["05", "ხარისხის კონტროლი", "ვამოწმებთ ზომას, ზედაპირს, მოძრავ ნაწილებსა და შეკვეთილ ფერს.", PackageCheck],
  ["06", "მიწოდება", "შეკვეთას კურიერს გადავცემთ. მის სტატუსს შენს ანგარიშში ნახავ.", Truck],
] as const;

const stepsEn = [
  ["01", "Choose a product", "Browse categories and choose the version, material, color, and quantity.", ClipboardCheck],
  ["02", "Pay securely", "Pay the full amount on BOG’s secure page, without installments or split payment.", CreditCard],
  ["03", "Operator review", "Once payment is confirmed, we check your options, delivery address and preparation time.", CheckCircle2],
  ["04", "We make it", "We make your item in the color and material you chose.", Printer],
  ["05", "Quality control", "We check dimensions, surface, moving parts, and the selected color.", PackageCheck],
  ["06", "Delivery", "Follow your order in your account after we hand it to the courier.", Truck],
] as const;

export default function HowItWorks() {
  const { language } = useLanguage();
  const georgian = language === "ka";
  const steps = georgian ? stepsKa : stepsEn;
  return (
    <section className="mx-auto max-w-6xl px-4 py-9 sm:px-6 lg:px-8 lg:py-14">
      <p className="text-sm font-semibold text-hooma-accent">Hooma</p>
      <h1 className="mt-3 text-3xl font-semibold sm:text-4xl">{georgian ? "როგორ შევუკვეთო?" : "How to order"}</h1>
      <p className="mt-4 max-w-2xl leading-7 text-hooma-muted">
        {georgian ? "ყოველ ნივთს შენთვის ვამზადებთ. სტანდარტულ შეკვეთას ჩვეულებრივ 3 სამუშაო დღეში ვამზადებთ გასაგზავნად. მიწოდების დრო მისამართზეა დამოკიდებული." : "Each item is made for you. Standard orders are usually ready for dispatch within 3 business days. Delivery time depends on your address."}
      </p>
      <ol className="mt-9 grid gap-x-8 sm:grid-cols-2 lg:grid-cols-3">
        {steps.map(([number, title, copy, Icon]) => (
          <li key={number} className="border-t border-hooma-text/15 py-6">
            <div className="flex items-center justify-between text-hooma-accent">
              <Icon size={22} aria-hidden /><span className="text-xs tabular-nums">{number}</span>
            </div>
            <h2 className="mt-4 text-lg font-semibold">{title}</h2>
            <p className="mt-2 text-sm leading-6 text-hooma-muted">{copy}</p>
          </li>
        ))}
      </ol>
      <div className="mt-6 grid gap-6 rounded-xl bg-hooma-panel p-6 sm:p-8 lg:grid-cols-[1fr_auto] lg:items-center">
        <div>
          <h2 className="text-xl font-semibold">{georgian ? "რა ღირს მიწოდება?" : "How much is delivery?"}</h2>
          <p className="mt-3 max-w-2xl text-sm leading-7">
            {georgian ? "სტანდარტული მიწოდება 5 ₾ ღირს. 100 ₾-დან ან აქტიური Hooma+ წევრობით მიწოდება უფასოა. პირველი 10 ნივთის მიწოდებაც უფასოა, თუ დარჩენილი ლიმიტი მთელ შეკვეთას ფარავს." : "Standard delivery costs ₾5. It’s free from ₾100 or with Hooma+. Your first 10 units also ship free if the remaining allowance covers the whole order."}
          </p>
          <Button href="/account/orders" variant="ghost" className="mt-2 underline underline-offset-4">{georgian ? "ჩემი შეკვეთები" : "My orders"}</Button>
        </div>
        <Button href="/shop">{georgian ? "კატალოგის ნახვა" : "Shop all"}<ArrowRight size={16} className="ml-2" /></Button>
      </div>
    </section>
  );
}
